using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record CreatePlayerRequest
(
    [Required, MaxLength(50)] string DisplayName
);
